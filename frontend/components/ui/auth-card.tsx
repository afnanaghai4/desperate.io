import { ReactNode } from "react";

type AuthCardProps = {
    title: string;
    subtitle: string;
    children: ReactNode;
    maxWidth?: "md" | "lg";
};

export default function AuthCard({
  title,
  subtitle,
  children,
  maxWidth = "md",
}: AuthCardProps) {
  return (
    <main className="w-full min-h-screen bg-gray-100 flex items-center justify-center px-4">
      <div className={`w-full ${maxWidth === "lg" ? "max-w-lg" : "max-w-md"} rounded-2xl bg-white shadow-lg p-8`}>
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900">{title}</h1>
          <p className="mt-2 text-sm text-gray-600">{subtitle}</p>
        </div>
        {children}
      </div>
    </main>
  );
}
