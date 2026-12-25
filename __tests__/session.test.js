import AsyncStorage from '@react-native-async-storage/async-storage';
import { logout } from '../src/services/session';

test('logout removes the session and leaves only the login screen', async () => {
  await AsyncStorage.multiSet([['token', 'x'], ['role', 'Tutor'], ['rememberEmail', 'a@b.c']]);
  const root = { getParent: () => undefined, reset: jest.fn() };
  const drawer = { getParent: () => root, reset: jest.fn() };

  await logout(drawer);

  expect(await AsyncStorage.getItem('token')).toBeNull();
  expect(await AsyncStorage.getItem('role')).toBeNull();
  expect(await AsyncStorage.getItem('rememberEmail')).toBe('a@b.c');
  expect(root.reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: 'AuthStack' }] });
  expect(drawer.reset).not.toHaveBeenCalled();
});
