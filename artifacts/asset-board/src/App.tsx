import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import AuthBoundary from "@/components/AuthBoundary";
import BillingBoundary from "@/components/BillingBoundary";
import Board from "@/pages/Board";
import Admin from "@/pages/Admin";
import Roadmap from "@/pages/Roadmap";
import Settings from "@/pages/Settings";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function Router() {
  return (
    <Switch>
      <Route path="/admin">
        <AuthBoundary>
          <Admin />
        </AuthBoundary>
      </Route>
      <Route path="/roadmap">
        <Roadmap />
      </Route>
      <Route path="/settings">
        <AuthBoundary>
          <BillingBoundary>
            <Settings />
          </BillingBoundary>
        </AuthBoundary>
      </Route>
      <Route path="/">
        <AuthBoundary>
          <BillingBoundary>
            <Board />
          </BillingBoundary>
        </AuthBoundary>
      </Route>
      <Route>
        <div className="min-h-screen flex flex-col items-center justify-center bg-background text-foreground">
          <h1 className="text-6xl font-display font-bold mb-4">404</h1>
          <p className="text-muted-foreground text-lg mb-8">Page not found</p>
          <a href={import.meta.env.BASE_URL} className="text-primary hover:underline">Return home</a>
        </div>
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
