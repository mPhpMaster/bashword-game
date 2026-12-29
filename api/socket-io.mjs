import { createBashwordServer } from '../server/dist/app.js';

const { httpServer } = createBashwordServer({ serveStatic: false });

export default httpServer;
