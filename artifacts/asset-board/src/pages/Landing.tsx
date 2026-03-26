import { motion } from "framer-motion";
import screenshotBoard from "@assets/screenshot-board.png";
import screenshotTags from "@assets/screenshot-tags.png";

export default function Landing() {
  const handleLogin = () => {
    window.location.href = `/api/login?returnTo=${encodeURIComponent(import.meta.env.BASE_URL)}`;
  };

  return (
    <div className="min-h-screen bg-white text-black overflow-x-hidden" style={{ fontFamily: "'DM Sans', sans-serif" }}>
      {/* Hero */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
        className="text-center px-6 pt-20 pb-16 max-w-5xl mx-auto"
      >
        <div className="inline-block mb-6">
          <span
            className="inline-block bg-orange-500 text-white text-xs font-bold tracking-[0.2em] uppercase px-4 py-2"
            style={{ fontFamily: "'Courier New', monospace" }}
          >
            🔒 AI-Powered Asset Management
          </span>
        </div>

        <h1
          className="text-6xl sm:text-7xl md:text-[6rem] lg:text-[7.5rem] font-black text-black leading-[0.85] tracking-[-0.04em] uppercase mb-8"
          style={{ fontFamily: "'Outfit', 'Impact', sans-serif" }}
        >
          MY
          <br />
          ASSETS
          <br />
          LOCKER
        </h1>

        <p className="text-lg md:text-xl text-gray-700 max-w-2xl mx-auto mb-4 leading-relaxed">
          We're creating more visual assets than ever before.
          <br />
          <span className="text-orange-500 font-bold">Stay organized.</span> Upload, tag, and find everything in one place.
        </p>

        <p
          className="text-sm text-gray-400 italic mb-10"
          style={{ fontFamily: "'Courier New', monospace" }}
        >
          "Your creative library deserves better than a messy folder."
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <button
            onClick={handleLogin}
            className="bg-black text-white text-lg font-bold uppercase tracking-wider px-10 py-4 border-4 border-black hover:bg-orange-500 hover:border-orange-500 transition-colors cursor-pointer"
          >
            Get Started
          </button>
          <button
            onClick={handleLogin}
            className="bg-white text-black text-lg font-bold uppercase tracking-wider px-10 py-4 border-4 border-black hover:bg-gray-100 transition-colors cursor-pointer"
          >
            Sign In
          </button>
        </div>
      </motion.div>

      {/* Divider bar */}
      <div className="w-full bg-orange-500 py-4">
        <div
          className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-12 text-white text-center"
          style={{ fontFamily: "'Courier New', monospace" }}
        >
          <div>
            <span className="text-2xl md:text-3xl font-black">AI</span>
            <span className="block text-xs uppercase tracking-[0.2em]">Auto-Tagging</span>
          </div>
          <div>
            <span className="text-2xl md:text-3xl font-black">∞</span>
            <span className="block text-xs uppercase tracking-[0.2em]">Collections</span>
          </div>
          <div>
            <span className="text-2xl md:text-3xl font-black">⚡</span>
            <span className="block text-xs uppercase tracking-[0.2em]">Instant Search</span>
          </div>
        </div>
      </div>

      {/* Screenshot Showcase */}
      <motion.section
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.2 }}
        className="max-w-6xl mx-auto px-6 py-16"
      >
        <div className="flex flex-col lg:flex-row gap-8">
          <div className="flex-1 flex flex-col gap-3">
            <div className="border-4 border-black overflow-hidden">
              <img
                src={screenshotBoard}
                alt="Asset Board main grid view"
                className="w-full h-auto block"
              />
            </div>
            <p
              className="text-xs uppercase tracking-[0.15em] font-bold text-gray-500"
              style={{ fontFamily: "'Courier New', monospace" }}
            >
              ↳ Your creative library, beautifully organized
            </p>
          </div>

          <div className="flex-1 flex flex-col gap-3">
            <div className="border-4 border-black overflow-hidden">
              <img
                src={screenshotTags}
                alt="AI tagging panel"
                className="w-full h-auto block"
              />
            </div>
            <p
              className="text-xs uppercase tracking-[0.15em] font-bold text-gray-500"
              style={{ fontFamily: "'Courier New', monospace" }}
            >
              ↳ AI tags your assets automatically
            </p>
          </div>
        </div>
      </motion.section>

      {/* Bottom CTA */}
      <div className="border-t-4 border-black py-12 text-center">
        <h2
          className="text-3xl md:text-5xl font-black uppercase tracking-tight mb-6"
          style={{ fontFamily: "'Outfit', 'Impact', sans-serif" }}
        >
          Stop losing assets.
        </h2>
        <button
          onClick={handleLogin}
          className="bg-orange-500 text-white text-lg font-bold uppercase tracking-wider px-10 py-4 border-4 border-black hover:bg-orange-600 transition-colors cursor-pointer"
        >
          Lock It Down →
        </button>
      </div>

      <div className="bg-black text-white py-4 text-center">
        <p
          className="text-xs uppercase tracking-[0.2em]"
          style={{ fontFamily: "'Courier New', monospace" }}
        >
          My Assets Locker — Built for creators who make too much cool stuff.
        </p>
      </div>
    </div>
  );
}
