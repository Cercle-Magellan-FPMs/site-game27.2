import { createMailTransport } from './transport';
export async function mailReady() {
  try {
    const { transport } = await createMailTransport();
    try {
      await transport.verify();
      return true;
    } finally {
      transport.close();
    }
  } catch {
    return false;
  }
}
