import { Eye } from 'lucide-react';

export function Logo() {
  return (
    <div className="flex items-center gap-3">
      <div className="bg-primary text-primary-foreground p-2.5 rounded-lg shadow-md">
        <Eye className="h-6 w-6" />
      </div>
      <h1 className="text-2xl font-bold font-headline tracking-tight">Visionary Guide</h1>
    </div>
  );
}
