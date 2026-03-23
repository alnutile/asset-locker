import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";

export default function Landing() {
  const handleLogin = () => {
    window.location.href = `/api/login?returnTo=${encodeURIComponent(import.meta.env.BASE_URL)}`;
  };

  return (
    <div className="min-h-screen bg-background relative overflow-hidden flex flex-col items-center justify-center">
      {/* Background elements */}
      <div className="absolute inset-0 z-0">
        <img 
          src={`${import.meta.env.BASE_URL}images/hero-bg.png`} 
          alt="Hero Background" 
          className="w-full h-full object-cover opacity-60 mix-blend-screen"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-transparent" />
      </div>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className="z-10 text-center max-w-3xl px-6"
      >
        <div className="inline-flex items-center justify-center px-4 py-1.5 mb-8 rounded-full border border-white/10 bg-white/5 backdrop-blur-md text-sm text-gray-300">
          <span className="flex h-2 w-2 rounded-full bg-primary mr-2 animate-pulse"></span>
          AI-Powered Asset Management
        </div>
        
        <h1 className="text-5xl md:text-7xl font-display font-bold text-white mb-6 leading-tight">
          Your Creative Assets, <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-primary">Intelligently Organized.</span>
        </h1>
        
        <p className="text-lg md:text-xl text-gray-400 mb-10 max-w-2xl mx-auto">
          Upload your images and let our vision AI automatically tag, sort, and organize them. Build your ultimate mood board without the manual labor.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Button size="lg" onClick={handleLogin} className="w-full sm:w-auto text-lg px-8 h-14">
            Get Started
          </Button>
          <Button size="lg" variant="glass" onClick={handleLogin} className="w-full sm:w-auto text-lg px-8 h-14">
            Sign In
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
