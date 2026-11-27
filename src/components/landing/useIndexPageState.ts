import { useNavigate } from "react-router-dom";

export interface LandingRoadmapItem {
  title: string;
  description: string;
  iconName: "users" | "check-circle" | "layers";
}

export function useIndexPageState() {
  const navigate = useNavigate();

  const roadmapItems: LandingRoadmapItem[] = [
    {
      title: "Kickoff vorbereiten",
      description: "Agenda, Stakeholder und Ressourcen fuer Woche 12 abstimmen.",
      iconName: "users",
    },
    {
      title: "Vergabe abschliessen",
      description:
        "Lieferantenentscheidung finalisieren und Vertragsentwurf teilen.",
      iconName: "check-circle",
    },
    {
      title: "Baustellenlogistik updaten",
      description:
        "Zeitfenster mit Zulieferern synchronisieren und Zugangsplaene versenden.",
      iconName: "layers",
    },
  ];

  const goToRoute = (path: string) => {
    navigate(path);
  };

  const startProject = () => {
    navigate("/projects");
  };

  return {
    roadmapItems,
    goToRoute,
    startProject,
  };
}
