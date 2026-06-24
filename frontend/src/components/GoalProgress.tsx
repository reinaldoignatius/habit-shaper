import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  current: number;
  target: number;
  status: "on_track" | "achieved" | "failed";
  achieved: boolean;
  targetDate: string;
  periodStart?: string;
  neverRelapsed?: boolean;
}

export function GoalProgress({ title, current, target, status, targetDate, periodStart, neverRelapsed }: Props) {
  const pct = Math.min(100, Math.round((current / target) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="font-heading text-lg font-normal">{title}</span>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">
            {neverRelapsed ? "No relapses" : `${current}/${target}`}
          </span>
          {status === "achieved" && <Badge variant="default" className="bg-green-600">Done ✓</Badge>}
          {status === "failed" && <Badge variant="destructive">Failed ✗</Badge>}
        </div>
      </div>
      <Progress
        value={pct}
        className={cn(
          status === "achieved" && "[&>div]:bg-green-600",
          status === "failed" && "[&>div]:bg-red-600",
        )}
      />
      <p className="text-xs text-muted-foreground">
        {periodStart ? `${periodStart} → ${targetDate}` : `by ${targetDate}`}
      </p>
    </div>
  );
}
