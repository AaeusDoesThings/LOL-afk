import { StyleSheet } from 'react-native';

export const SIZE = 300;
export const STROKE = 10;

export const styles = StyleSheet.create({
    wrap: { alignItems: 'center', paddingVertical: 16 },
    circle: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: '#0a1e28', alignItems: 'center', justifyContent: 'center', gap: 8 },
    ring: { position: 'absolute', top: 0, left: 0 },
    title: { color: '#f0e6d2', fontSize: 30, fontWeight: '800', fontFamily: 'Georgia', letterSpacing: 1 },
    sub: { color: '#a09b8c', fontSize: 16 },
    button: { marginTop: -34, width: 190, paddingVertical: 16, backgroundColor: '#1e2328', borderColor: '#0ac8b9', borderWidth: 2, borderRadius: 6, shadowColor: '#0ac8b9', shadowOpacity: 0.8, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
    buttonText: { color: '#cdfafa', fontSize: 18, fontWeight: '800', textAlign: 'center', letterSpacing: 2 },
    error: { color: '#ff6b6b', marginTop: 12, textAlign: 'center' },
});