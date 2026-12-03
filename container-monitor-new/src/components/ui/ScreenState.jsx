import { AlertTriangle, LoaderCircle, PackageOpen } from "lucide-react";

export default function ScreenState({ type = "empty", title, description, action }) {
  const Icon = type === "loading" ? LoaderCircle : type === "error" ? AlertTriangle : PackageOpen;
  return (
    <div className="flex min-h-64 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/60 p-8 text-center">
      <div className="max-w-sm">
        <Icon className={`mx-auto mb-4 size-8 text-slate-400 ${type === "loading" ? "animate-spin" : ""}`} aria-hidden="true" />
        <h2 className="font-semibold text-slate-800">{title}</h2>
        {description && <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>}
        {action && <div className="mt-5">{action}</div>}
      </div>
    </div>
  );
}
