export const getAuth = () => ({ verifyIdToken: async (t) => ({ uid: t, auth_time: Math.floor(Date.now() / 1000) }) });
