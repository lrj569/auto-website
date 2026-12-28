'use client';

import { openSignIn } from './google-session';
import { useUser } from './use-user';
import UserProfileMenu from '../nav/user-profile-menu';
import { Button } from '../ui/button';

export default function AuthButton() {
  const { user } = useUser();
  if (user) return <UserProfileMenu user={user} />;

  return (
    <Button
      type="button"
      variant="default"
      className="cursor-pointer bg-primary px-6 py-2 text-primary-foreground hover:bg-primary/90"
      onClick={openSignIn}
    >
      Login
    </Button>
  );
}
