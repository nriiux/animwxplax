export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_credentials: {
        Row: {
          email: string
          id: number
          password_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          email: string
          id?: number
          password_hash: string
          updated_at?: string
        }
        Update: {
          email?: string
          id?: number
          password_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      airing_scan_logs: {
        Row: {
          added: number
          content_id: string | null
          finished_at: string | null
          id: string
          message: string | null
          started_at: string
          status: string
          trigger_kind: string
        }
        ComputedFields: never
        Insert: {
          added?: number
          content_id?: string | null
          finished_at?: string | null
          id?: string
          message?: string | null
          started_at?: string
          status: string
          trigger_kind: string
        }
        Update: {
          added?: number
          content_id?: string | null
          finished_at?: string | null
          id?: string
          message?: string | null
          started_at?: string
          status?: string
          trigger_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "airing_scan_logs_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      airing_schedules: {
        Row: {
          airing_at: string | null
          anilist_id: number | null
          content_id: string
          failure_count: number
          last_added: number
          last_attempt_at: string | null
          last_error: string | null
          last_success_at: string | null
          lease_until: string | null
          metadata_source: string | null
          next_episode: number | null
          next_scan_at: string | null
          related_releases: NonNullable<Json>
          release_status: string
          research_due_at: string
          research_error: string | null
          researched_at: string | null
          titles: NonNullable<Json>
          total_episodes: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          airing_at?: string | null
          anilist_id?: number | null
          content_id: string
          failure_count?: number
          last_added?: number
          last_attempt_at?: string | null
          last_error?: string | null
          last_success_at?: string | null
          lease_until?: string | null
          metadata_source?: string | null
          next_episode?: number | null
          next_scan_at?: string | null
          related_releases?: NonNullable<Json>
          release_status?: string
          research_due_at?: string
          research_error?: string | null
          researched_at?: string | null
          titles?: NonNullable<Json>
          total_episodes?: number | null
          updated_at?: string
        }
        Update: {
          airing_at?: string | null
          anilist_id?: number | null
          content_id?: string
          failure_count?: number
          last_added?: number
          last_attempt_at?: string | null
          last_error?: string | null
          last_success_at?: string | null
          lease_until?: string | null
          metadata_source?: string | null
          next_episode?: number | null
          next_scan_at?: string | null
          related_releases?: NonNullable<Json>
          release_status?: string
          research_due_at?: string
          research_error?: string | null
          researched_at?: string | null
          titles?: NonNullable<Json>
          total_episodes?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "airing_schedules_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: true
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      api_logs: {
        Row: {
          created_at: string
          endpoint: string
          id: string
          latency_ms: number | null
          note: string | null
          provider: string | null
          status: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endpoint: string
          id?: string
          latency_ms?: number | null
          note?: string | null
          provider?: string | null
          status?: number | null
        }
        Update: {
          created_at?: string
          endpoint?: string
          id?: string
          latency_ms?: number | null
          note?: string | null
          provider?: string | null
          status?: number | null
        }
        Relationships: []
      }
      api_providers: {
        Row: {
          active: boolean
          audio: string
          base_url: string
          created_at: string
          id: string
          last_checked_at: string | null
          last_status: string
          name: string
          priority: number
          provider_path: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          audio?: string
          base_url: string
          created_at?: string
          id?: string
          last_checked_at?: string | null
          last_status?: string
          name: string
          priority?: number
          provider_path: string
        }
        Update: {
          active?: boolean
          audio?: string
          base_url?: string
          created_at?: string
          id?: string
          last_checked_at?: string | null
          last_status?: string
          name?: string
          priority?: number
          provider_path?: string
        }
        Relationships: []
      }
      api_rejections: {
        Row: {
          created_at: string
          group_key: string
          id: string
          slugs: string[]
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_key: string
          id?: string
          slugs?: string[]
          title: string
        }
        Update: {
          created_at?: string
          group_key?: string
          id?: string
          slugs?: string[]
          title?: string
        }
        Relationships: []
      }
      contents: {
        Row: {
          auto_sync: boolean
          auto_sync_days: number[]
          auto_synced_at: string | null
          cover_url: string | null
          created_at: string
          description: string | null
          hd_checked_at: string | null
          hd_cover_url: string | null
          id: string
          kind: string
          last_seen_at: string
          source_id: string
          stable_key: string
          title: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          auto_sync?: boolean
          auto_sync_days?: number[]
          auto_synced_at?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          hd_checked_at?: string | null
          hd_cover_url?: string | null
          id?: string
          kind?: string
          last_seen_at?: string
          source_id: string
          stable_key: string
          title: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          auto_sync?: boolean
          auto_sync_days?: number[]
          auto_synced_at?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          hd_checked_at?: string | null
          hd_cover_url?: string | null
          id?: string
          kind?: string
          last_seen_at?: string
          source_id?: string
          stable_key?: string
          title?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contents_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      episode_reactions: {
        Row: {
          device_id: string
          episode: number
          slug: string
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          device_id: string
          episode: number
          slug: string
          updated_at?: string
          value: number
        }
        Update: {
          device_id?: string
          episode?: number
          slug?: string
          updated_at?: string
          value?: number
        }
        Relationships: []
      }
      episodes: {
        Row: {
          content_id: string
          created_at: string
          id: string
          last_seen_at: string
          number: number | null
          playback_urls: NonNullable<Json>
          season: number | null
          sort_order: number
          stable_key: string
          title: string | null
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          content_id: string
          created_at?: string
          id?: string
          last_seen_at?: string
          number?: number | null
          playback_urls?: NonNullable<Json>
          season?: number | null
          sort_order?: number
          stable_key: string
          title?: string | null
          updated_at?: string
          url?: string | null
        }
        Update: {
          content_id?: string
          created_at?: string
          id?: string
          last_seen_at?: string
          number?: number | null
          playback_urls?: NonNullable<Json>
          season?: number | null
          sort_order?: number
          stable_key?: string
          title?: string | null
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "episodes_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      extension_repos: {
        Row: {
          created_at: string
          extension_count: number
          format: string | null
          id: string
          index_url: string | null
          last_error: string | null
          last_synced_at: string | null
          name: string
          source_count: number
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          extension_count?: number
          format?: string | null
          id?: string
          index_url?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          name: string
          source_count?: number
          url: string
        }
        Update: {
          created_at?: string
          extension_count?: number
          format?: string | null
          id?: string
          index_url?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          name?: string
          source_count?: number
          url?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          lang: string
          last_error: string | null
          p256dh: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          lang?: string
          last_error?: string | null
          p256dh: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          lang?: string
          last_error?: string | null
          p256dh?: string
        }
        Relationships: []
      }
      release_research: {
        Row: {
          id: number
          last_error: string | null
          last_success_at: string | null
          lease_until: string | null
          next_run_at: string
          releases: NonNullable<Json>
          scan_lease_until: string | null
        }
        ComputedFields: never
        Insert: {
          id?: number
          last_error?: string | null
          last_success_at?: string | null
          lease_until?: string | null
          next_run_at?: string
          releases?: NonNullable<Json>
          scan_lease_until?: string | null
        }
        Update: {
          id?: number
          last_error?: string | null
          last_success_at?: string | null
          lease_until?: string | null
          next_run_at?: string
          releases?: NonNullable<Json>
          scan_lease_until?: string | null
        }
        Relationships: []
      }
      series: {
        Row: {
          added_at: string
          content_id: string | null
          id: string
          image: string | null
          last_episode_seen: number | null
          season: number | null
          slug: string
          source: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          content_id?: string | null
          id?: string
          image?: string | null
          last_episode_seen?: number | null
          season?: number | null
          slug: string
          source?: string
          title: string
          updated_at?: string
        }
        Update: {
          added_at?: string
          content_id?: string | null
          id?: string
          image?: string | null
          last_episode_seen?: number | null
          season?: number | null
          slug?: string
          source?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      sources: {
        Row: {
          created_at: string
          enabled: boolean
          ext_meta: Json | null
          id: string
          last_error: string | null
          last_synced_at: string | null
          name: string
          progress: NonNullable<Json>
          repo_id: string | null
          status: string
          sync_started_at: string | null
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          ext_meta?: Json | null
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          name: string
          progress?: NonNullable<Json>
          repo_id?: string | null
          status?: string
          sync_started_at?: string | null
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          ext_meta?: Json | null
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          name?: string
          progress?: NonNullable<Json>
          repo_id?: string | null
          status?: string
          sync_started_at?: string | null
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "sources_repo_id_fkey"
            columns: ["repo_id"]
            isOneToOne: false
            referencedRelation: "extension_repos"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_logs: {
        Row: {
          created_at: string
          id: string
          message: string | null
          source_id: string | null
          stats: NonNullable<Json>
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message?: string | null
          source_id?: string | null
          stats?: NonNullable<Json>
          status: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string | null
          source_id?: string | null
          stats?: NonNullable<Json>
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sync_logs_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_airing_scan: {
        Args: { p_content_id: string; p_now: string }
        Returns: boolean
      }
      claim_airing_tick: { Args: { p_now: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
