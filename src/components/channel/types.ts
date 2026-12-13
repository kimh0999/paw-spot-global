/** 보는 사람. 로그인하지 않았으면 null — 쓰기·댓글·신고는 로그인으로 보낸다. */
export interface ChannelViewer {
  nickname: string | null;
}
