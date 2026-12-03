import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-bold transition-[background,color,box-shadow,transform] duration-300 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        gold: "bg-primary bg-[linear-gradient(180deg,rgba(255,255,255,0.28),transparent_55%)] text-primary-foreground shadow-[0_12px_28px_-12px_var(--primary),inset_0_1px_0_rgba(255,255,255,0.35)] hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-12px_var(--primary),inset_0_1px_0_rgba(255,255,255,0.45)]",
        outline: "border border-gold/40 bg-tint text-foreground backdrop-blur hover:border-gold hover:bg-gold/10",
        ghost: "text-muted-foreground hover:bg-tint-strong hover:text-foreground",
        dark: "bg-ink text-plaster hover:bg-[#2b1d19] [.theme-dark_&]:bg-tint-strong [.theme-dark_&]:text-foreground [.theme-dark_&]:ring-1 [.theme-dark_&]:ring-line",
        danger: "bg-destructive/15 text-red-700 [.theme-dark_&]:text-[#f19a97] ring-1 ring-destructive/40 hover:bg-destructive/25",
      },
      size: {
        sm: "h-9 px-4 text-[13px]",
        md: "h-11 px-6",
        lg: "h-13 px-8 text-[15px]",
        icon: "size-10",
      },
    },
    defaultVariants: { variant: "gold", size: "md" },
  },
)

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : "button"
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
})
Button.displayName = "Button"

export { buttonVariants }
