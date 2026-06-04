export type LocalPost = {
  id: string;
  imageUri: string;
  caption: string | null;
  trackTitle: string | null;
  createdAt: string;
  expiresAt: string;
};

let posts: LocalPost[] = [];

export function addLocalPost(post: LocalPost) {
  posts = [post, ...posts];
}

export function getActiveLocalPosts() {
  const now = Date.now();
  return posts.filter((p) => new Date(p.expiresAt).getTime() > now);
}
