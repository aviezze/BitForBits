import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Shield, BarChart3, Paperclip, Calendar, Zap, ArrowRight } from "lucide-react";
import { Navbar } from "@/components/Navbar";

const features = [
  { icon: Shield, title: "AI-Powered Routing", description: "Complaints are automatically classified and routed to the right authority using intelligent AI analysis." },
  { icon: BarChart3, title: "Track Progress", description: "Monitor your complaints in real-time from submission to resolution with status updates." },
  { icon: Paperclip, title: "File Attachments", description: "Attach images and documents to your complaints for better context and faster resolution." },
  { icon: Calendar, title: "Event Hub", description: "Stay updated with campus events, workshops, and activities happening across BITS Pilani." },
];

export default function Landing() {
  const scrollToFeatures = () => {
    document.getElementById('features-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-background overflow-hidden">
      <Navbar />

      <section className="relative min-h-[90vh] flex items-center justify-center px-4">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-1/4 w-72 h-72 rounded-full bg-primary/10 blur-3xl animate-float" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full bg-accent/10 blur-3xl animate-float" style={{ animationDelay: '2s' }} />
        </div>

        <div className="relative z-10 text-center max-w-4xl mx-auto">
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}>
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 mb-8">
              <Zap className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium text-primary">AI-Powered Campus Management</span>
            </div>
          </motion.div>

          <motion.h1 className="font-display text-5xl sm:text-6xl md:text-7xl font-extrabold tracking-tight mb-6"
            initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.1 }}>
            <span className="text-gradient">BitForBits</span><br />
            <span className="text-foreground">Campus Connect</span>
          </motion.h1>

          <motion.p className="text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto mb-10"
            initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.2 }}>
            Streamline hostel complaints at BITS Pilani with intelligent routing, real-time tracking, and seamless campus event management.
          </motion.p>

          <motion.div className="flex flex-col sm:flex-row items-center justify-center gap-4"
            initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.3 }}>
            <Button variant="gradient" size="lg" asChild>
              <Link to="/auth">Get Started <ArrowRight className="ml-2 h-5 w-5" /></Link>
            </Button>
            <Button variant="outline" size="lg" onClick={scrollToFeatures}>
              Learn More
            </Button>
          </motion.div>
        </div>
      </section>

      <section id="features-section" className="py-24 px-4">
        <div className="max-w-6xl mx-auto">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-16">
            <h2 className="font-display text-4xl font-bold mb-4">
              Everything you need to <span className="text-gradient">stay connected</span>
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">A comprehensive platform designed for BITS Pilani students and authorities</p>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {features.map((feature, idx) => (
              <motion.div key={feature.title} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: idx * 0.1 }}>
                <div className="glass-card p-6 card-hover h-full">
                  <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-primary to-accent flex items-center justify-center mb-4">
                    <feature.icon className="h-6 w-6 text-primary-foreground" />
                  </div>
                  <h3 className="font-display text-xl font-semibold mb-2">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground">{feature.description}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-24 px-4">
        <div className="max-w-4xl mx-auto text-center glass-card p-12">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
            <h2 className="font-display text-4xl font-bold mb-4">Ready to make a difference?</h2>
            <p className="text-lg text-muted-foreground mb-8">Join BITSians using BitForBits to improve campus life</p>
            <Button variant="gradient" size="lg" asChild>
              <Link to="/auth">Get Started Now <ArrowRight className="ml-2 h-5 w-5" /></Link>
            </Button>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
