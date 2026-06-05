import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  current: number;
  target: number;
  achieved: boolean;
  targetDate: string;
}

export function GoalProgress({ title, current, target, achieved, targetDate }: Props) {
  const pct = Math.min(100, Math.round((current / target) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span>{title}</span>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">{current}/{target}</span>
          {achieved && <Badge variant="default" className="bg-green-600">Done ✓</Badge>}
        </div>
      </div>
      <Progress value={pct} className={cn(achieved && "[&>div]:bg-green-600")} />
      <p className="text-xs text-muted-foreground">by {targetDate}</p>
    </div>
  );
}
