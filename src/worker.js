// The demo itself is plain files. This only sends its video.
import { tourVideo } from './tour-video.js';
export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/tour.mp4') return tourVideo(request, env.ASSETS);
    return env.ASSETS.fetch(request);
  },
};
