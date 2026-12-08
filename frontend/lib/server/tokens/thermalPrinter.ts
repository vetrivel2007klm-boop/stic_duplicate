import 'server-only';
import { spawn } from 'node:child_process';
import { writeFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { EscPos } from './escpos';
import { TICKET_ORG_NAME, TICKET_TITLE, tokenSerial } from '@/lib/tokens/tokenFormat';

/**
 * Raw ESC/POS printing from the Next.js server to a USB thermal printer.
 *
 * The server must run on the machine the printer is plugged into.
 *   macOS / Linux : CUPS queue, sent with `lp -o raw`
 *   Windows       : installed printer, sent as a RAW job through winspool
 *
 * Config (env, all optional):
 *   THERMAL_PRINTER_NAME  OS printer / queue name. Default: the system default printer.
 *   THERMAL_PRINTER_COLS  Characters per line. Default 42 (80mm), use 32 for 58mm.
 *   AUTO_PRINT_SESSIONS   Meals printed automatically, comma separated.
 *                         Default "BREAKFAST,LUNCH,DINNER". Use "NONE" to disable.
 */

export interface SlipData {
  tokenNumber: string;
  studentId: string;
  studentName: string;
  department?: string;
  year?: number;
  category?: 'Student' | 'Intern';
  startupName?: string;
  session: string;
  /** Pre-formatted, e.g. "18-10-2026" */
  dateText: string;
  /** Pre-formatted, e.g. "07:52 AM" */
  timeText: string;
  isTest?: boolean;
}

export interface PrintResult {
  success: boolean;
  message: string;
}

const FOOTER = 'Valid for 1 meal only - Non-transferable';

export function getAutoPrintSessions(): string[] {
  const raw = (process.env.AUTO_PRINT_SESSIONS ?? 'BREAKFAST,LUNCH,DINNER').trim().toUpperCase();
  if (!raw || raw === 'NONE') return [];
  return raw.split(',').map(s => s.trim()).filter(Boolean);
}

/** Splits text into lines of at most `width` characters, breaking between words. */
function wrapWords(text: string, width: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > width && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function buildTokenSlip(d: SlipData): Buffer {
  const cols = Number(process.env.THERMAL_PRINTER_COLS) || 42;
  const p = new EscPos(cols);
  const isIntern = d.category === 'Intern' || d.studentId.startsWith('INT-');

  if (d.isTest) {
    p.align('center').bold(true).line('*** PRINTER TEST ***').bold(false).line('Alignment and density check').feed(1);
    p.align('left').rule('=');
    p.line('0123456789'.repeat(Math.ceil(cols / 10)).slice(0, cols));
    p.line('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnop'.slice(0, cols));
    p.rule('=').feed(1);
  }

  // Organisation name: double height, normal width, so it stays on one line.
  p.align('center').bold(true).size(1, 2);
  for (const line of wrapWords(TICKET_ORG_NAME, cols)) p.line(line);
  p.size(1, 1).bold(false);
  p.line('FOOD TOKEN SYSTEM - MESS COUNTER');
  p.align('left').rule('-');

  // TOKEN NUMBER label, then INCUBATION - 001 (the running number: 001, 002, ...), then the date and the
  // meal side by side. Sizes are kept modest on purpose: this printer ignores the very large sizes, and
  // reverse (white-on-black) printing is never used because it can leave the printer printing black.
  const serial = tokenSerial(d.tokenNumber);
  const mealLine = `${d.dateText}  ${d.session.toUpperCase()}`;
  // Double width only when the line still fits the paper.
  const mealWidth = mealLine.length * 2 <= cols ? 2 : 1;
  p.align('center').bold(true).line('TOKEN NUMBER');
  p.size(2, 2).line(`${TICKET_TITLE} - ${serial}`);
  p.size(mealWidth, 2).line(mealLine);
  p.size(1, 1).bold(false);
  p.align('left').rule('-');

  p.row(isIntern ? 'INTERN:' : 'STUDENT:', d.studentName);
  p.row('ID NO:', d.studentId);
  p.row('TIME:', d.timeText);
  p.rule('-');

  p.align('center').wrap(FOOTER).line('Printed via Incubation Terminal');
  p.cut();
  return p.build();
}

function run(cmd: string, args: string[], stdin?: Buffer): Promise<{ code: number; out: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', c => (out += c));
    child.stderr.on('data', c => (out += c));
    child.on('error', reject);
    child.on('close', code => resolve({ code: code ?? 1, out: out.trim() }));
    child.stdin.end(stdin);
  });
}

/** Name of the macOS/Linux CUPS queue to use. */
async function cupsQueue(): Promise<string> {
  if (process.env.THERMAL_PRINTER_NAME) return process.env.THERMAL_PRINTER_NAME;
  const { out } = await run('lpstat', ['-d']);
  const m = /destination:\s*(.+)$/m.exec(out);
  if (!m) throw new Error('No default printer found. Set THERMAL_PRINTER_NAME.');
  return m[1].trim();
}

const WIN_RAW_SCRIPT = `
param([string]$Printer, [string]$File)
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public class RawPrint {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Ansi)]
  public class DOCINFO { [MarshalAs(UnmanagedType.LPStr)] public string Name; [MarshalAs(UnmanagedType.LPStr)] public string Output; [MarshalAs(UnmanagedType.LPStr)] public string Type; }
  [DllImport("winspool.drv", CharSet=CharSet.Ansi, SetLastError=true)] public static extern bool OpenPrinter(string n, out IntPtr h, IntPtr d);
  [DllImport("winspool.drv")] public static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", CharSet=CharSet.Ansi, SetLastError=true)] public static extern bool StartDocPrinter(IntPtr h, int l, [In] DOCINFO d);
  [DllImport("winspool.drv")] public static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv")] public static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv")] public static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError=true)] public static extern bool WritePrinter(IntPtr h, byte[] b, int c, out int w);
}
"@
if (-not $Printer) { $Printer = (Get-CimInstance Win32_Printer | Where-Object Default).Name }
$bytes = [IO.File]::ReadAllBytes($File)
$h = [IntPtr]::Zero
if (-not [RawPrint]::OpenPrinter($Printer, [ref]$h, [IntPtr]::Zero)) { throw "Cannot open printer '$Printer'" }
$di = New-Object RawPrint+DOCINFO; $di.Name = "Food Token"; $di.Type = "RAW"
[void][RawPrint]::StartDocPrinter($h, 1, $di); [void][RawPrint]::StartPagePrinter($h)
$w = 0; [void][RawPrint]::WritePrinter($h, $bytes, $bytes.Length, [ref]$w)
[void][RawPrint]::EndPagePrinter($h); [void][RawPrint]::EndDocPrinter($h); [void][RawPrint]::ClosePrinter($h)
`;

export async function sendRaw(data: Buffer): Promise<PrintResult> {
  try {
    if (process.platform === 'win32') {
      const file = join(tmpdir(), `token-${randomUUID()}.bin`);
      const script = join(tmpdir(), 'rawprint.ps1');
      await writeFile(file, data);
      await writeFile(script, WIN_RAW_SCRIPT);
      try {
        const ps = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command',
          `& '${script}' -File '${file}'${process.env.THERMAL_PRINTER_NAME ? ` -Printer '${process.env.THERMAL_PRINTER_NAME}'` : ''}`];
        const { code, out } = await run('powershell.exe', ps);
        if (code !== 0) return { success: false, message: out || 'Windows print failed.' };
      } finally {
        unlink(file).catch(() => {});
      }
      return { success: true, message: 'Sent to printer.' };
    }

    const queue = await cupsQueue();
    const { code, out } = await run('lp', ['-d', queue, '-o', 'raw'], data);
    if (code !== 0) return { success: false, message: out || `lp exited with code ${code}` };
    return { success: true, message: `Sent to "${queue}". ${out}`.trim() };
  } catch (e: any) {
    return { success: false, message: e?.message || 'Printing failed.' };
  }
}

export function printTokenSlip(d: SlipData): Promise<PrintResult> {
  return sendRaw(buildTokenSlip(d));
}
