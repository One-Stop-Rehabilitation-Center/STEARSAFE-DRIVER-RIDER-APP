export const LocalNotifications = {
  checkPermissions: async () => ({ display: 'granted' }),
  requestPermissions: async () => ({ display: 'granted' }),
  schedule: async () => ({}),
  cancel: async () => {},
  getPending: async () => ({ notifications: [] }),
};
