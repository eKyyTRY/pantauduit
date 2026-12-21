import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("skeleton-block rounded-md", className)}
      {...props}
    />
  )
}

export { Skeleton }
