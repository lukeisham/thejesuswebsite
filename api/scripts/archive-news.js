// Runs one news archiving pass by hand: node api/scripts/archive-news.js
// The API also runs it every hour (lib/news-archiving.js).

require('../config/load-env')();
const { archiveFallenNews } = require('../lib/news-archiving');

async function main() {
    const { found, created, failed } = await archiveFallenNews();
    console.log(`News archiving: ${found} existing copies linked, ${created} new copies made, ${failed} failed.`);
    if (failed > 0) process.exitCode = 1;
}

if (require.main === module) {
    main().catch((error) => {
        console.error(error);
        process.exit(1);
    });
}
