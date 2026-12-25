const localtunnel = require('localtunnel');

(async () => {
  try {
    const tunnel = await localtunnel({ port: 8000, subdomain: 'nexalearn-v9' });
    console.log('Tunnel URL:', tunnel.url);

    tunnel.on('close', () => {
      console.log('Tunnel closed');
      process.exit(1);
    });

    tunnel.on('error', (err) => {
      console.error('Tunnel error:', err);
    });
  } catch (err) {
    console.error('Failed to open tunnel:', err);
    process.exit(1);
  }
})();
