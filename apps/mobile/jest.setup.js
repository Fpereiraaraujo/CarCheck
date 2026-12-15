/* global jest */
// Ver jest/reanimatedMock.js.
jest.mock('react-native-reanimated', () => require('./jest/reanimatedMock'));
// O expo-router/testing-library troca o mock por `react-native-reanimated/mock`: aponta para o mesmo.
jest.mock('react-native-reanimated/mock', () => require('./jest/reanimatedMock'));
