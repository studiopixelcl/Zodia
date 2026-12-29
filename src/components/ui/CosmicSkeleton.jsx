"use client";
import React from 'react';

export function FeedPostSkeleton() {
  return (
    <div className="rounded-3xl border border-white/10 bg-[#0b1020]/70 p-4 space-y-3 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-white/10 shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-32 rounded-full bg-white/10" />
          <div className="h-2.5 w-20 rounded-full bg-white/5" />
        </div>
        <div className="h-5 w-16 rounded-full bg-white/5" />
      </div>
      <div className="space-y-2 pt-1">
        <div className="h-3 w-full rounded-full bg-white/10" />
        <div className="h-3 w-4/5 rounded-full bg-white/5" />
      </div>
      <div className="flex items-center gap-2 pt-2 border-t border-white/5">
        <div className="h-8 w-20 rounded-xl bg-white/10" />
        <div className="h-8 w-20 rounded-xl bg-white/5" />
        <div className="h-8 w-10 rounded-xl bg-white/5 ml-auto" />
      </div>
    </div>
  );
}

export function ListRowSkeleton() {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 animate-pulse">
      <div className="h-12 w-12 rounded-full bg-white/10 shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="h-3.5 w-28 rounded-full bg-white/10" />
        <div className="h-2.5 w-44 rounded-full bg-white/5" />
      </div>
    </div>
  );
}
