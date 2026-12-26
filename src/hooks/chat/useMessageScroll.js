import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

export function useMessageScroll(conversationId, reduceMotion) {
  const flatListRef = useRef(null);
  const isNearBottom = useRef(true);
  const shouldScrollToEnd = useRef(true);
  const lastScrolledMessageKey = useRef(null);
  const scrollMetrics = useRef({ height: 0, offset: 0 });
  const historyScrollAnchor = useRef(null);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useLayoutEffect(() => {
    isNearBottom.current = true;
    shouldScrollToEnd.current = true;
    lastScrolledMessageKey.current = null;
    scrollMetrics.current = { height: 0, offset: 0 };
    historyScrollAnchor.current = null;
  }, [conversationId]);

  // Track keyboard show/hide to adapt bottom padding cleanly
  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (event) => {
        if (Platform.OS === 'ios' && !reduceMotion) Keyboard.scheduleLayoutAnimation(event);
        setIsKeyboardVisible(true);
        if (isNearBottom.current) {
          shouldScrollToEnd.current = true;
          flatListRef.current?.getScrollResponder()?.scrollToEnd({ animated: !reduceMotion });
        }
      }
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      (event) => {
        if (Platform.OS === 'ios' && !reduceMotion) Keyboard.scheduleLayoutAnimation(event);
        setIsKeyboardVisible(false);
      }
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [reduceMotion]);

  const prepareForHistoryLoad = useCallback(() => {
    isNearBottom.current = false;
    shouldScrollToEnd.current = false;
    if (Platform.OS === 'web') {
      historyScrollAnchor.current = { ...scrollMetrics.current, target: scrollMetrics.current.offset };
    }
  }, []);

  const resetHistoryAnchor = useCallback(() => {
    historyScrollAnchor.current = null;
  }, []);

  const onScroll = useCallback(({ nativeEvent }) => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    scrollMetrics.current.offset = contentOffset.y;
    // A content resize is not the user scrolling away from the bottom.
    if (Math.abs(contentSize.height - scrollMetrics.current.height) < 1) {
      isNearBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 80;
      if (historyScrollAnchor.current && Math.abs(contentOffset.y - historyScrollAnchor.current.target) > 1) {
        historyScrollAnchor.current = null;
      }
    }
  }, []);

  const onScrollBeginDrag = useCallback(() => {
    isNearBottom.current = false;
    shouldScrollToEnd.current = false;
    historyScrollAnchor.current = null;
  }, []);

  const onLayout = useCallback(() => {
    if (isNearBottom.current || shouldScrollToEnd.current) {
      flatListRef.current?.getScrollResponder()?.scrollToEnd({ animated: false });
    }
  }, []);

  const onContentSizeChange = useCallback((height, latestKey) => {
    scrollMetrics.current.height = height;
    if (historyScrollAnchor.current) {
      const anchor = historyScrollAnchor.current;
      // Virtualized rows are measured in batches, not in one content resize.
      anchor.target = Math.max(0, anchor.offset + height - anchor.height);
      flatListRef.current?.scrollToOffset({
        offset: anchor.target,
        animated: false,
      });
      return;
    }
    if (isNearBottom.current || shouldScrollToEnd.current) {
      // Use actual content height, not FlatList's estimates for variable-height bubbles.
      flatListRef.current?.getScrollResponder()?.scrollToEnd({
        animated: !reduceMotion && !!lastScrolledMessageKey.current && latestKey !== lastScrolledMessageKey.current,
      });
      lastScrolledMessageKey.current = latestKey;
      shouldScrollToEnd.current = false;
    }
  }, [reduceMotion]);

  return {
    flatListRef,
    isNearBottom,
    shouldScrollToEnd,
    isKeyboardVisible,
    prepareForHistoryLoad,
    resetHistoryAnchor,
    scrollHandlers: {
      onScroll,
      onScrollBeginDrag,
      onLayout,
      onContentSizeChange,
    },
  };
}
