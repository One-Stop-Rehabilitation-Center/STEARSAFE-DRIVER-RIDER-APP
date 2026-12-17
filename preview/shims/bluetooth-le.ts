const no = async () => { throw new Error('Bluetooth is not available in the preview. Use the STEARSafe app with a Guard module.'); };
export const BleClient = { initialize: no, requestDevice: no, connect: no, disconnect: no, read: no, write: no, startNotifications: no };
