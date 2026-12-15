import type { InviteMessageProps } from "../buddies.types";

/**
 * A buddy invite page that has no one to show (E05-T05): "Link no longer
 * valid" or "This is your link". Like `EmptyState` (icon, calm text, one
 * action), plus a heading, since it is the page's whole content.
 */
export function InviteMessage({
  icon,
  title,
  description,
  action,
}: InviteMessageProps) {
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-4 px-4 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-surface text-muted-foreground">
        {icon}
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}
