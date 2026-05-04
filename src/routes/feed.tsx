import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";

export const Route = createFileRoute("/feed")({
  component: FeedPage,
});

function FeedPage() {
  const [posts, setPosts] = useState<any[]>([]);
  const [content, setContent] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchPosts();
  }, []);

  async function fetchPosts() {
    const { data } = await supabase
      .from("posts")
      .select("*, profiles(username, avatar_url)")
      .order("created_at", { ascending: false });
    if (data) setPosts(data);
  }

  async function handlePost() {
    setLoading(true);
    const user = (await supabase.auth.getUser()).data.user;
    if (!user) return;

    let image_url = null;

    if (image) {
      const fileExt = image.name.split(".").pop();
      const fileName = `${user.id}-${Date.now()}.${fileExt}`;
      await supabase.storage.from("posts").upload(fileName, image);
      const { data: urlData } = supabase.storage
        .from("posts")
        .getPublicUrl(fileName);
      image_url = urlData.publicUrl;
    }

    await supabase.from("posts").insert({
      user_id: user.id,
      content,
      image_url,
    });

    setContent("");
    setImage(null);
    setLoading(false);
    fetchPosts();
  }

  return (
    <div className="max-w-2xl mx-auto p-4">
      <div className="bg-gray-800 rounded-xl p-4 mb-6">
        <textarea
          className="w-full bg-gray-700 text-white rounded-lg p-3 mb-3"
          rows={3}
          placeholder="اكتب حاجة..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <div className="flex items-center justify-between">
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setImage(e.target.files?.[0] || null)}
            className="text-gray-400 text-sm"
          />
          <button
            onClick={handlePost}
            disabled={loading || (!content && !image)}
            className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg"
          >
            {loading ? "جاري النشر..." : "نشر"}
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {posts.map((post) => (
          <div key={post.id} className="bg-gray-800 rounded-xl p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-purple-600 flex items-center justify-center text-white font-bold">
                {post.profiles?.username?.[0]?.toUpperCase() || "?"}
              </div>
              <span className="text-white font-medium">
                {post.profiles?.username || "مجهول"}
              </span>
            </div>
            {post.content && (
              <p className="text-gray-200 mb-3">{post.content}</p>
            )}
            {post.image_url && (
              <img
                src={post.image_url}
                alt="post"
                className="w-full rounded-lg"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}