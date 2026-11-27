import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { DropResult } from "@hello-pangea/dnd";
import { useDashboardConfig, type WidgetId } from "@/hooks/useDashboardConfig";

export function useDashboardPageState() {
  const navigate = useNavigate();
  const [showQuickStart, setShowQuickStart] = useState(false);
  const [loading, setLoading] = useState(true);
  const [configWidget, setConfigWidget] = useState<WidgetId | null>(null);

  const dashboardConfig = useDashboardConfig();
  const { widgets, moveWidget } = dashboardConfig;

  useEffect(() => {
    const loadDashboard = async () => {
      setLoading(true);
      const hasInvitedTeam = localStorage.getItem("bauplan_team_invited");
      const onboardingCompleted = localStorage.getItem(
        "bauplan_onboarding_completed"
      );

      if (onboardingCompleted && !hasInvitedTeam) {
        setShowQuickStart(true);
      }

      await new Promise((resolve) => setTimeout(resolve, 800));
      setLoading(false);
    };

    loadDashboard();
  }, []);

  const dismissQuickStart = () => {
    setShowQuickStart(false);
    localStorage.setItem("bauplan_quickstart_dismissed", "true");
  };

  const goToTeamInvite = () => {
    navigate("/settings");
  };

  const goToRoute = (href: string) => {
    navigate(href);
  };

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return;

    const visibleWidgets = widgets
      .filter((widget) => widget.visible)
      .sort((left, right) => left.order - right.order);

    const sourceWidget = visibleWidgets[result.source.index];
    const destinationWidget = visibleWidgets[result.destination.index];

    const fromAbsoluteIndex = widgets.findIndex(
      (widget) => widget.id === sourceWidget.id
    );
    const toAbsoluteIndex = widgets.findIndex(
      (widget) => widget.id === destinationWidget.id
    );

    moveWidget(fromAbsoluteIndex, toAbsoluteIndex);
  };

  const closeConfigWidget = () => {
    setConfigWidget(null);
  };

  return {
    showQuickStart,
    loading,
    configWidget,
    setConfigWidget,
    dismissQuickStart,
    goToTeamInvite,
    goToRoute,
    handleDragEnd,
    closeConfigWidget,
    ...dashboardConfig,
  };
}
