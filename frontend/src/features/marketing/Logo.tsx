import { Ship } from "lucide-react";

export default function Logo() {
  return (
    <span className="flex items-center gap-2">
      <span className="rounded-md bg-blue-600 p-1.5"><Ship className="h-4 w-4 text-white" aria-hidden /></span>
      <span className="text-lg font-semibold tracking-tight">Freight<span className="text-blue-600">Sight</span></span>
    </span>
  );
}
