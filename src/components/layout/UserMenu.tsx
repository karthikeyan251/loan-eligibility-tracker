"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import {
  LogOut,
  Settings,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Role } from "@/generated/prisma/enums";

interface UserMenuProps {
  user: {
    name: string;
    email: string;
    role: Role;
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "LW";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function UserMenu({ user }: UserMenuProps) {
  const initials = getInitials(user.name);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            className="h-10 gap-2.5 rounded-lg px-2 hover:bg-muted"
            aria-label="Open user menu"
          >
            <Avatar className="size-8 border border-border">
              <AvatarFallback className="bg-primary-soft text-primary text-xs font-semibold">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="hidden md:flex flex-col items-start text-left leading-tight">
              <span className="text-sm font-medium text-foreground max-w-[130px] truncate">
                {user.name}
              </span>
              <span className="text-[11px] text-muted-foreground max-w-[130px] truncate">
                {user.email}
              </span>
            </div>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-60 p-1.5">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 py-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">
                  {user.name}
                </p>
                <p className="text-xs font-normal text-muted-foreground truncate">
                  {user.email}
                </p>
              </div>
              {user.role === "ADMIN" ? (
                <Badge variant="secondary" className="text-[10px]">
                  Admin
                </Badge>
              ) : null}
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          render={
            <Link href="/profile" className="cursor-pointer w-full">
              <UserIcon className="size-4" />
              Profile
            </Link>
          }
        />
        <DropdownMenuItem
          render={
            <Link href="/settings" className="cursor-pointer w-full">
              <Settings className="size-4" />
              Settings
            </Link>
          }
        />
        {user.role === "ADMIN" ? (
          <DropdownMenuItem
            render={
              <Link href="/admin" className="cursor-pointer w-full">
                <ShieldCheck className="size-4" />
                Admin Console
              </Link>
            }
          />
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          className="cursor-pointer"
          onClick={() => {
            void signOut({ callbackUrl: "/login" });
          }}
        >
          <LogOut className="size-4" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

