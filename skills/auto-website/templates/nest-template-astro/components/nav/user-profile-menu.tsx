'use client';

import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { signOut } from "@/components/auth/google-session";
import type { UserResource } from "@/components/auth/use-user";
import Link from "@/src/compat/link";
import { useCallback, useState } from "react";
import FastMenu from "@/components/profile/FastMenu";

interface UserProfileMenuProps {
  user: UserResource;
}

export default function UserProfileMenu({ user }: UserProfileMenuProps) {
  const [pathname, setPathname] = useState('');

  const initials = `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`;

  const readPathnameOnce = useCallback(() => {
    if (typeof window !== 'undefined') {
      setPathname(window.location.pathname);
    }
  }, []);

  const handleSignOut = (close: () => void) => {
    close();
    signOut();
  };


  return (
    <>
      <FastMenu
        align="end"
        trigger={() => (
          <Button 
            variant="ghost"
            aria-label="Account menu"
            className="relative h-8 w-8 rounded-full"
          >
            <Avatar className="h-8 w-8">
              <AvatarImage 
                src={user.imageUrl} 
                alt={user.username || ''} 
                width={32}
                height={32}
                loading="lazy"
                decoding="async"
              />
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
          </Button>
        )}
      >
        {(close) => (
          <div className="p-1" onLoad={readPathnameOnce}>
            <div className="px-3 py-2">
              <div className="flex flex-col space-y-1">
                <p className="text-sm font-medium leading-none">{user.fullName || user.username}</p>
                <p className="text-xs leading-none text-muted-foreground">
                  {user.primaryEmailAddress?.emailAddress}
                </p>
              </div>
            </div>
            <div className="h-px bg-border my-1" />
            <button
              className={`flex w-full items-center px-2 py-2 text-sm rounded-md hover:bg-muted ${
                pathname === `/profile` ? 'bg-muted font-semibold' : ''
              }`}
              onClick={close}
            >
              <Link href={`/profile`} prefetch={false} className="w-full text-left">
                Profile
              </Link>
            </button>
            <div className="h-px bg-border my-1" />
            <button
              className="flex w-full items-center px-2 py-2 text-sm rounded-md hover:bg-muted"
              onClick={() => handleSignOut(close)}
            >
              Sign Out
            </button>
          </div>
        )}
      </FastMenu>
    </>
  );
}
