import { createBashwordServer } from './app.js';

const PORT = Number(process.env.PORT || 4000);
const { httpServer } = createBashwordServer({ serveStatic: true });

httpServer.listen(PORT, () => {
  console.log(`Bashword server listening on http://localhost:${PORT}`);
});
