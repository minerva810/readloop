import { Redirect } from 'expo-router';
import { useReadLoop } from '../store';

export default function Index() {
  const { signedIn } = useReadLoop();
  return <Redirect href={signedIn ? '/(tabs)' : '/login'} />;
}
