import * as React from "react";
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Separator } from "@/components/ui/separator";
import NotificationBell from "@/components/NotificationBell";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

interface LayoutWithSidebarProps {
  children: React.ReactNode;
  breadcrumbItems?: Array<{
    label: string;
    href?: string;
  }>;
  pageTitle?: string;
  brand?: { name: string; logo: string };
}

export function LayoutWithSidebar({
  children,
  breadcrumbItems = [],
  pageTitle,
  brand,
}: LayoutWithSidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const searchParams = new URLSearchParams(window.location.search);
  const isTearOff = searchParams.get("tearoff") === "true";
  const tearOffRoute = searchParams.get("route");

  useEffect(() => {
    if (!isTearOff || !tearOffRoute || !tearOffRoute.startsWith("/")) {
      return;
    }

    if (location.pathname === tearOffRoute) {
      return;
    }

    navigate(`${tearOffRoute}?tearoff=true`, { replace: true });
  }, [isTearOff, tearOffRoute, location.pathname, navigate]);

  if (isTearOff) {
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-transparent text-foreground overflow-hidden w-full flex items-center justify-center p-4">
        {children}
      </main>
    );
  }

  return (
    <SidebarProvider>
      <AppSidebar brand={brand} />
      <SidebarInset>
        <header className="flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-[[data-collapsible=icon]]/sidebar-wrapper:h-12">
          <div className="flex items-center gap-2 px-4 flex-1">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 h-4" />
            {breadcrumbItems.length > 0 && (
              <Breadcrumb>
                <BreadcrumbList>
                  {breadcrumbItems.map((item, index) => (
                    <React.Fragment key={index}>
                      <BreadcrumbItem className="block">
                        {item.href ? (
                          <BreadcrumbLink href={item.href}>
                            {item.label}
                          </BreadcrumbLink>
                        ) : (
                          <BreadcrumbPage>{item.label}</BreadcrumbPage>
                        )}
                      </BreadcrumbItem>
                      {index < breadcrumbItems.length - 1 && (
                        <BreadcrumbSeparator className="block" />
                      )}
                    </React.Fragment>
                  ))}
                </BreadcrumbList>
              </Breadcrumb>
            )}
            {pageTitle &&
              (!breadcrumbItems.length ||
                pageTitle !==
                  breadcrumbItems[breadcrumbItems.length - 1].label) && (
                <h1 className="text-lg font-semibold block">{pageTitle}</h1>
              )}
          </div>

          <div className="flex items-center gap-2 px-4 text-xs font-semibold">
            <NotificationBell />
          </div>
        </header>

          <div
            key={location.pathname}
            id="main-content"
            tabIndex={-1}
            className="flex flex-1 flex-col gap-4 p-4 pt-0"
          >
            {children}
          </div>
      </SidebarInset>

    </SidebarProvider>
  );
}
