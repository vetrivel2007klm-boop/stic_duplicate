import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { runAsUser } from '@/lib/server/tokens/context';
import { handle } from '@/lib/server/http';
import { getDailyFoodList, getLetterMealSessionCounts } from '@/lib/server/tokens/foodListActions';

export async function GET(req: NextRequest) {
  let user;
  try {
    user = await requireUser(req, ['ADMIN', 'TOKEN']);
  } catch (error) {
    return (await handle('Unauthorized', async () => { throw error; }));
  }
  return runAsUser(user, () => handleGET(req));
}

async function handleGET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date') || new Date().toISOString().split('T')[0];

    const [foodList, mealCounts] = await Promise.all([
      getDailyFoodList(date),
      getLetterMealSessionCounts(date),
    ]);

    return NextResponse.json({
      success: true,
      institution: 'Sri Sairam Engineering College',
      department: 'Incubation Centre',
      date: foodList.date,
      status: foodList.status,
      finalizedBy: foodList.finalizedBy,
      finalizedAt: foodList.finalizedAt,
      totalCount: foodList.entries.length,
      mealCounts,
      students: foodList.entries.map((e, index) => ({
        sNo: index + 1,
        studentId: e.studentId,
        studentName: e.studentName,
        department: e.department,
        year: e.year,
      })),
    });
  } catch (error) {
    console.error('API food request letter error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error while fetching letter data.' },
      { status: 500 }
    );
  }
}
