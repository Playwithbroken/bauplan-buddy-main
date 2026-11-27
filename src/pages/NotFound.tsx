import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useNotFoundPageState } from "@/components/status/useNotFoundPageState";

const NotFound = () => {
  const { pathname } = useNotFoundPageState();

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 p-6">
      <div className="max-w-lg text-center">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-muted-foreground">
          404
        </p>
        <h1 className="mt-4 text-4xl font-bold">Seite nicht gefunden</h1>
        <p className="mt-4 text-lg text-gray-600">
          Fuer <span className="font-medium text-foreground">{pathname}</span> gibt es aktuell keine Route.
        </p>
        <Button asChild className="mt-8">
          <Link to="/dashboard">Zum Dashboard</Link>
        </Button>
        <div className="mt-3">
          <Link to="/" className="text-sm text-blue-600 hover:underline">
            Zur Startseite
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
