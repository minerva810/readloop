import { Redirect } from 'expo-router';
import { useReadLoop } from '../store';

export default function Index() {
  const { signedIn, requiresOnboarding } = useReadLoop();
  if (!signedIn) return <Redirect href="/login" />;
  return <Redirect href={requiresOnboarding ? '/onboarding' : '/(tabs)'} />;
}
