'use strict';
/* Run a Blackbox internet relay on any computer with Node.js:  node relay-server.js 8787
 * The Cloudflare version in the server folder does the same job without a computer of your own. */
const { createRelay } = require('./live-lan');
const port = parseInt(process.argv[2] || process.env.PORT || '8787', 10);
createRelay({ port }).then(r => console.log('Blackbox relay on port ' + r.port));
