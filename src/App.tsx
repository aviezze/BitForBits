import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import Index from "./pages/Index";
import NewComplaint from "./pages/NewComplaint";
import Events from "./pages/Events";
import AddEvent from "./pages/AddEvent";
import Settings from "./pages/Settings";
import AuthorityDashboard from "./pages/AuthorityDashboard";
import OperatorDashboard from "./pages/OperatorDashboard";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/dashboard" element={<Index />} />
            <Route path="/complaint/new" element={<NewComplaint />} />
            <Route path="/events" element={<Events />} />
            <Route path="/events/new" element={<AddEvent />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/authority" element={<AuthorityDashboard />} />
            <Route path="/operator" element={<OperatorDashboard />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
