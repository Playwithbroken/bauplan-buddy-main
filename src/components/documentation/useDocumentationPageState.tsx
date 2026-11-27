import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Calendar, FolderOpen, HelpCircle } from "lucide-react";
import { userGuides } from "@/content/userGuides";
import { troubleshootingGuides } from "@/content/troubleshooting";
import { DocumentationService } from "@/services/documentationService";
import type { SearchResult } from "@/types/documentation";

interface DocumentationArticle {
  id: string;
  title: string;
  content: string;
  tags: string[];
  difficulty: "Anfänger" | "Fortgeschritten" | "Experte";
  lastUpdated: string;
  readTime: string;
  type: "guide" | "tutorial" | "reference" | "faq";
}

interface DocumentationSection {
  id: string;
  title: string;
  icon: React.ReactNode;
  description: string;
  articles: DocumentationArticle[];
}

type SearchFilters = {
  difficulty: string[];
  type: string[];
  section: string[];
};

const emptyFilters: SearchFilters = {
  difficulty: [],
  type: [],
  section: [],
};

export function useDocumentationPageState() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSection, setSelectedSection] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<string | null>(null);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(),
  );
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearchMode, setIsSearchMode] = useState(false);
  const [searchFilters, setSearchFilters] =
    useState<SearchFilters>(emptyFilters);
  const [showFilters, setShowFilters] = useState(false);

  const documentationSections: DocumentationSection[] = useMemo(
    () => [
      {
        id: "getting-started",
        title: "Erste Schritte",
        icon: <BookOpen className="h-5 w-5" />,
        description: "Grundlagen und Einrichtung von Bauplan Buddy",
        articles: [
          {
            id: "interface-overview",
            title: "Benutzeroberfläche im Überblick",
            content:
              "Lernen Sie die wichtigsten Elemente der Benutzeroberfläche kennen...",
            tags: ["Interface", "Navigation", "Grundlagen"],
            difficulty: "Anfänger",
            lastUpdated: "2024-03-13",
            readTime: "7 min",
            type: "guide",
          },
        ],
      },
      {
        id: "appointments",
        title: "Terminverwaltung",
        icon: <Calendar className="h-5 w-5" />,
        description: "Termine erstellen, verwalten und organisieren",
        articles: Object.entries(userGuides.appointments).map(
          ([key, guide]) => ({
            id: key,
            title: guide.title,
            content: guide.content,
            tags: guide.tags,
            difficulty: guide.difficulty as
              "Anfänger" | "Fortgeschritten" | "Experte",
            lastUpdated: "2024-03-15",
            readTime: guide.readTime,
            type: "guide" as const,
          }),
        ),
      },
      {
        id: "projects",
        title: "Projektverwaltung",
        icon: <FolderOpen className="h-5 w-5" />,
        description: "Projekte planen, überwachen und abschließen",
        articles: Object.entries(userGuides.projects).map(([key, guide]) => ({
          id: key,
          title: guide.title,
          content: guide.content,
          tags: guide.tags,
          difficulty: guide.difficulty as
            "Anfänger" | "Fortgeschritten" | "Experte",
          lastUpdated: "2024-03-14",
          readTime: guide.readTime,
          type: "guide" as const,
        })),
      },
      {
        id: "calendar",
        title: "Kalender-Integration",
        icon: <Calendar className="h-5 w-5" />,
        description: "Externe Kalender verbinden und synchronisieren",
        articles: Object.entries(userGuides.calendar).map(([key, guide]) => ({
          id: key,
          title: guide.title,
          content: guide.content,
          tags: guide.tags,
          difficulty: guide.difficulty as
            "Anfänger" | "Fortgeschritten" | "Experte",
          lastUpdated: "2024-03-12",
          readTime: guide.readTime,
          type: "guide" as const,
        })),
      },
      {
        id: "troubleshooting",
        title: "Problemlösung",
        icon: <HelpCircle className="h-5 w-5" />,
        description: "Häufige Probleme und deren Lösungen",
        articles: Object.entries(troubleshootingGuides).map(([key, guide]) => ({
          id: key,
          title: guide.title,
          content: guide.content,
          tags: guide.tags,
          difficulty: guide.difficulty as
            "Anfänger" | "Fortgeschritten" | "Experte",
          lastUpdated: "2024-03-10",
          readTime: guide.readTime,
          type: "faq" as const,
        })),
      },
    ],
    [],
  );

  const performSearch = useCallback(
    (query: string) => {
      if (!query.trim()) {
        setSearchResults([]);
        setIsSearchMode(false);
        return;
      }

      let filteredResults = DocumentationService.searchArticles(query);

      if (searchFilters.difficulty.length > 0) {
        filteredResults = filteredResults.filter((result) =>
          searchFilters.difficulty.includes(result.article.difficulty),
        );
      }

      if (searchFilters.type.length > 0) {
        filteredResults = filteredResults.filter((result) =>
          searchFilters.type.includes(result.article.type),
        );
      }

      if (searchFilters.section.length > 0) {
        filteredResults = filteredResults.filter((result) =>
          searchFilters.section.includes(result.sectionId),
        );
      }

      setSearchResults(filteredResults);
      setIsSearchMode(true);
    },
    [searchFilters],
  );

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      performSearch(searchQuery);
    }, 300);

    return () => window.clearTimeout(timeoutId);
  }, [searchQuery, performSearch]);

  const filteredContent = useMemo(() => {
    if (isSearchMode) return [];
    return documentationSections;
  }, [documentationSections, isSearchMode]);

  const selectedSectionData = useMemo(
    () =>
      documentationSections.find((section) => section.id === selectedSection) ??
      null,
    [documentationSections, selectedSection],
  );

  const activeArticle = useMemo(
    () =>
      selectedSectionData?.articles.find(
        (article) => article.id === selectedArticle,
      ) ?? null,
    [selectedArticle, selectedSectionData],
  );

  const clearSearch = () => {
    setSearchQuery("");
    setSearchResults([]);
    setIsSearchMode(false);
  };

  const toggleFilter = (filterType: keyof SearchFilters, value: string) => {
    setSearchFilters((prev) => ({
      ...prev,
      [filterType]: prev[filterType].includes(value)
        ? prev[filterType].filter((entry) => entry !== value)
        : [...prev[filterType], value],
    }));
  };

  const clearAllFilters = () => {
    setSearchFilters(emptyFilters);
  };

  const hasActiveFilters =
    searchFilters.difficulty.length > 0 ||
    searchFilters.type.length > 0 ||
    searchFilters.section.length > 0;

  const toggleSection = (sectionId: string) => {
    setExpandedSections((current) => {
      const nextExpanded = new Set(current);
      if (nextExpanded.has(sectionId)) {
        nextExpanded.delete(sectionId);
      } else {
        nextExpanded.add(sectionId);
      }
      return nextExpanded;
    });
  };

  const openArticle = (sectionId: string, articleId: string) => {
    setSelectedSection(sectionId);
    setSelectedArticle(articleId);
    setIsSearchMode(false);
  };

  const closeArticle = () => {
    setSelectedSection(null);
    setSelectedArticle(null);
  };

  return {
    searchQuery,
    setSearchQuery,
    selectedSection,
    selectedArticle,
    expandedSections,
    searchResults,
    isSearchMode,
    searchFilters,
    showFilters,
    setShowFilters,
    documentationSections,
    filteredContent,
    activeArticle,
    clearSearch,
    toggleFilter,
    clearAllFilters,
    hasActiveFilters,
    toggleSection,
    openArticle,
    closeArticle,
  };
}
