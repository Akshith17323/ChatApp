import { useLayoutEffect } from 'react';
import { useAppTheme } from '../../context/ThemeContext';
import ChatHeaderTitle from '../../components/chat/ChatHeaderTitle';

export function useChatHeader(navigation, { title, type, memberCount }) {
  const { colors } = useAppTheme();

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <ChatHeaderTitle title={title} type={type} memberCount={memberCount} />
      ),
      headerBackTitle: 'Messages',
      headerTintColor: colors.primary,
      headerStyle: {
        backgroundColor: colors.surface,
      },
      headerShadowVisible: true,
    });
  }, [navigation, title, type, memberCount, colors]);
}
