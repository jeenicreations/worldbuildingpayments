import { Building2 } from "lucide-react";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E91E63] text-white shadow-sm">
        <Building2 className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <div
          className={`font-bold tracking-tight text-[#2D2D34] ${
            compact ? "text-sm leading-tight" : "text-base leading-tight"
          }`}
        >
          WORLD BUILDING STAFF
        </div>
        <div className="text-xs font-medium text-[#E91E63]">
          Employee Payment Management System
        </div>
      </div>
    </div>
  );
}
