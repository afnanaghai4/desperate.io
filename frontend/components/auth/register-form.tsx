'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

import { signupUser, checkAuth } from '@/lib/auth-api';
import AuthCard from '../ui/auth-card';
import InputField from '../ui/input-field';
import AuthButton from '../ui/auth-button';
import GoogleAuthButton from './google-auth-button';

export default function RegisterForm() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  // Check if user is already logged in on component mount
  useEffect(() => {
    const verifyAuth = async () => {
      const userInfo = await checkAuth();
      if (userInfo) {
        // User is already authenticated, redirect to dashboard
        router.push('/dashboard');
      } else {
        // User is not authenticated, show signup form
        setIsCheckingAuth(false);
      }
    };

    verifyAuth();
  }, [router]);

  if (isCheckingAuth) {
    return (
      <AuthCard
        maxWidth="lg"
        title="Welcome!"
        subtitle="Sign up to get started."
      >
        <div className="flex items-center justify-center py-8">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-300 border-t-black"></div>
        </div>
      </AuthCard>
    );
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');

    const trimmedUsername = username.trim();
    if (trimmedUsername.length < 3) {
      setError('Username must be at least 3 characters long.');
      return;
    }

    setIsLoading(true);

    try {
       await signupUser({ username: trimmedUsername, email, password });
      router.push('/profile/setup');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Signup failed. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthCard
      maxWidth="lg"
      title="Welcome!"
      subtitle="Sign up to get started."
    >
      <GoogleAuthButton disabled={isLoading} />

      <div className="my-5 flex items-center gap-3 text-xs font-medium uppercase text-gray-400">
        <div className="h-px flex-1 bg-gray-200" />
        <span>or</span>
        <div className="h-px flex-1 bg-gray-200" />
      </div>

      <form className="space-y-5" onSubmit={handleSubmit}>
        {error && (
          <div className="rounded bg-red-50 p-3 text-sm text-red-600">
            {error}
          </div>
        )}
        <InputField
          id="username"
          label="Username"
          type="text"
          placeholder="Enter your username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
          disabled={isLoading}
        />
        <InputField
          id="email"
          label="Email"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          disabled={isLoading}
        />
        <InputField
          id="password"
          label="Password"
          type="password"
          placeholder="Enter your Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          disabled={isLoading}
        />
        <AuthButton text={isLoading ? 'Signing Up...' : 'Sign Up'} disabled={isLoading} />
      </form>

      <p className="mt-6 text-center text-sm text-gray-600">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-black underline">
          Log In
        </Link>
      </p>
    </AuthCard>
  );
}
