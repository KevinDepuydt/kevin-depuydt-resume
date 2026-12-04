import { FileStack, FileText, Briefcase, Library, Settings, type LucideIcon } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { Toaster } from '@/components/ui/sonner';

const links: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'CV', icon: FileText, end: true },
  { to: '/library', label: 'Bibliothèque', icon: Library },
  { to: '/offers', label: 'Offres', icon: Briefcase },
  { to: '/settings', label: 'Réglages', icon: Settings },
];

/** Sidebar navigation wrapping every route except the print page. Only the chrome carries #app-shell (hidden at print). */
export default function AppShell() {
  return (
    <SidebarProvider>
      <Sidebar id="app-shell" collapsible="icon">
        <SidebarHeader>
          <div className="flex items-center gap-2 px-2 py-1 font-semibold">
            <FileStack className="size-5 shrink-0" />
            <span className="truncate group-data-[collapsible=icon]:hidden">Fabrique à CV</span>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {links.map(({ to, label, icon: Icon, end }) => (
                  <SidebarMenuItem key={to}>
                    <NavLink to={to} end={end}>
                      {({ isActive }) => (
                        <SidebarMenuButton asChild isActive={isActive} tooltip={label}>
                          <span>
                            <Icon />
                            <span>{label}</span>
                          </span>
                        </SidebarMenuButton>
                      )}
                    </NavLink>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <div className="p-2" data-screen-only>
          <SidebarTrigger />
        </div>
        <div className="px-6 pb-6">
          <Outlet />
        </div>
      </SidebarInset>
      <div data-screen-only>
        <Toaster />
      </div>
    </SidebarProvider>
  );
}
