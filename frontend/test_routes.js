const http = require('http');

async function checkUrl(url) {
  return new Promise((resolve) => {
    http.get(url, (res) => {
      resolve({ url, status: res.statusCode });
    }).on('error', (err) => {
      resolve({ url, error: err.message });
    });
  });
}

async function testFrontend() {
  const routes = [
    '/',
    '/login',
    '/attendance',
    '/mentors',
    '/students',
    '/projects',
    '/internships',
    '/profile',
    '/student-login',
    '/student-dashboard',
    '/students/add',
  ];

  console.log('Testing Frontend Routes:');
  for (const r of routes) {
    const res = await checkUrl(`http://localhost:${process.env.APP_PORT || 3000}${r}`);
    console.log(`  ${r.padEnd(25)} -> ${res.status || 'ERROR: ' + res.error}`);
  }
}

async function main() {
  await testFrontend();
}

main();
