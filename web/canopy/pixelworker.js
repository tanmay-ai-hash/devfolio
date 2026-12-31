// works out one texture's pixels and hands them back without copying
import { barkBand, concreteBand } from './pixels.js?v=3';

onmessage = ({ data: [job, from, to] }) => {
  const made = job === 'bark' ? barkBand(from, to) : concreteBand(job === 'wet', from, to);
  postMessage(made, made.layers.map((layer) => layer.buffer));
};
