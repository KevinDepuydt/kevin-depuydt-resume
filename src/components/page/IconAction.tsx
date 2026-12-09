import { cloneElement, ComponentProps, MouseEventHandler, ReactElement } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

interface IconActionProps {
  label: string;
  /** Tooltip text when it should differ from the accessible name. */
  tooltip?: string;
  icon: LucideIcon;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  /** Render the caller's child (e.g. a Link) instead of a button; the icon is then added inside it. */
  asChild?: boolean;
  variant?: ComponentProps<typeof Button>['variant'];
  disabled?: boolean;
  'aria-expanded'?: boolean;
  'aria-controls'?: string;
  children?: ReactElement<{ children?: unknown }>;
}

/** Icon-only button with an accessible name and a tooltip. */
export default function IconAction({ label, tooltip, icon: Icon, onClick, asChild, variant = 'ghost', disabled, 'aria-expanded': ariaExpanded, 'aria-controls': ariaControls, children }: IconActionProps) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button size="icon" variant={variant} aria-label={label} onClick={onClick} disabled={disabled} aria-expanded={ariaExpanded} aria-controls={ariaControls} asChild={asChild}>
            {asChild && children ? (
              cloneElement(children, undefined, <Icon />)
            ) : (
              <Icon />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{tooltip ?? label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
