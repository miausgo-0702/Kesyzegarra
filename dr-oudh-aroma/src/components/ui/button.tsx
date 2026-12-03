import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-[background,color,box-shadow,transform] duration-300 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        gold: "bg-[linear-gradient(180deg,#e9d39b_0%,#c9a45c_45%,#9c7a35_100%)] text-[#140f05] shadow-[0_10px_30px_-10px_rgba(201,164,92,0.7),inset_0_1px_0_rgba(255,255,255,0.5)] hover:shadow-[0_14px_40px_-8px_rgba(201,164,92,0.9),inset_0_1px_0_rgba(255,255,255,0.6)]",
        outline: "border border-gold/40 bg-white/[0.02] text-foreground backdrop-blur hover:border-gold hover:bg-gold/10",
        ghost: "text-muted-foreground hover:bg-white/5 hover:text-foreground",
        dark: "bg-[#1b1a15] text-foreground ring-1 ring-white/10 hover:bg-[#25231c]",
        danger: "bg-destructive/15 text-[#f19a97] ring-1 ring-destructive/40 hover:bg-destructive/25",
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
