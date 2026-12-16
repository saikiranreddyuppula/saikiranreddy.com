import type { NextPage } from "next";
import Head from "next/head";
import { useState, useCallback } from "react";

// Components
import SmoothScroll from "../components/SmoothScroll";
import Hero from "../components/Hero";
import Engineering from "../components/Engineering";
import MountainSection from "../components/MountainSection";
import Chapters from "../components/Chapters";
import Contact from "../components/Contact";
import CustomCursor from "../components/CustomCursor";
import Navbar from "../components/Navbar";
import Loader from "../components/Loader";

const Home: NextPage = () => {
  const [loading, setLoading] = useState(true);
  const [webGL, setWebGL] = useState(false);
  const handleReady = useCallback(() => setWebGL(true), []);

  const handleLoaderFinish = useCallback(() => {
    setLoading(false);
  }, []);

  return (
    <>
      <Head>
        <title>Sai Kiran Reddy | Solution Architect & Engineer</title>
        <meta
          name="description"
          content="Portfolio of Sai Kiran Reddy - A Solution Architect and Software Engineer specializing in scalable systems, cloud architecture, and digital transformation."
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#000000" />

        {/* Open Graph */}
        <meta
          property="og:title"
          content="Sai Kiran Reddy | Solution Architect & Engineer"
        />
        <meta
          property="og:description"
          content="Architecting digital solutions that transform complexity into clarity."
        />
        <meta property="og:type" content="website" />

        {/* Favicon */}
        <link rel="icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" href="/logo.png" />
      </Head>

      {/* Loader */}
      {loading && (
        <div
          style={{
            position: "fixed",
            zIndex: 9999,
            inset: 0,
            background: "#000",
          }}
        >
          <Loader onReady={handleReady} onFinish={handleLoaderFinish} />
        </div>
      )}

      {/* Main Content */}
      <CustomCursor />

      <div className={`app-content ${loading ? "app-content--hidden" : ""}`} inert={loading}>
        <SmoothScroll loading={loading}>
          <Navbar />
          <main>
            <Hero loading={loading} webGL={webGL} />
            <Engineering webGL={webGL} />
            <MountainSection webGL={webGL} />
            <Chapters webGL={webGL} />
            <Contact />
          </main>
        </SmoothScroll>
      </div>
    </>
  );
};

export default Home;
