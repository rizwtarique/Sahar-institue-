import {
  handlePortalEndpoint,
  type PortalReqLike,
  type PortalResLike,
} from '../lib/portalService.js';

export default async function handler(req: PortalReqLike, res: PortalResLike): Promise<void> {
  await handlePortalEndpoint(req, res, 'faculty');
}
