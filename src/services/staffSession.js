const STAFF_SESSION_KEY = 'homey_bowl_staff_session';
const STAFF_ROLES = ['admin', 'manager', 'operator'];

export const getStaffSession = () => {
  const savedSession = sessionStorage.getItem(STAFF_SESSION_KEY);
  if (!savedSession) return null;

  let session;
  try {
    session = JSON.parse(savedSession);
  } catch {
    sessionStorage.removeItem(STAFF_SESSION_KEY);
    return null;
  }

  if (
    typeof session?.access !== 'string'
    || !session.user
    || typeof session.user.username !== 'string'
    || !STAFF_ROLES.includes(session.user.role)
  ) {
    sessionStorage.removeItem(STAFF_SESSION_KEY);
    return null;
  }
  return {
    access: session.access,
    user: {
      username: session.user.username,
      role: session.user.role,
    },
  };
};

export const saveStaffSession = (session) => {
  if (
    typeof session?.access !== 'string'
    || !session.user
    || typeof session.user.username !== 'string'
    || !STAFF_ROLES.includes(session.user.role)
  ) {
    throw new Error('The staff sign-in service returned an invalid session.');
  }
  sessionStorage.setItem(
    STAFF_SESSION_KEY,
    JSON.stringify({
      access: session.access,
      user: {
        username: session.user.username,
        role: session.user.role,
      },
    }),
  );
};

export const clearStaffSession = () => {
  sessionStorage.removeItem(STAFF_SESSION_KEY);
};
