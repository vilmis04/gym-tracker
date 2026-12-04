export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      buddy_connections: {
        Row: {
          addressee_id: string;
          created_at: string;
          id: string;
          requester_id: string;
          responded_at: string | null;
          status: Database["public"]["Enums"]["buddy_connection_status"];
        };
        ComputedFields: never;
        Insert: {
          addressee_id: string;
          created_at?: string;
          id?: string;
          requester_id?: string;
          responded_at?: string | null;
          status?: Database["public"]["Enums"]["buddy_connection_status"];
        };
        Update: {
          addressee_id?: string;
          created_at?: string;
          id?: string;
          requester_id?: string;
          responded_at?: string | null;
          status?: Database["public"]["Enums"]["buddy_connection_status"];
        };
        Relationships: [
          {
            foreignKeyName: "buddy_connections_addressee_id_fkey";
            columns: ["addressee_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "buddy_connections_requester_id_fkey";
            columns: ["requester_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      deleted_users: {
        Row: {
          deleted_at: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          deleted_at?: string;
          id: string;
        };
        Update: {
          deleted_at?: string;
          id?: string;
        };
        Relationships: [];
      };
      gym_sessions: {
        Row: {
          completed_at: string | null;
          created_at: string;
          id: string;
          location: string | null;
          owner_id: string;
          scheduled_at: string;
          started_at: string | null;
          status: Database["public"]["Enums"]["gym_session_status"];
          title: string | null;
          updated_at: string;
          is_session_editable: boolean | null;
        };
        ComputedFields: "is_session_editable";
        Insert: {
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          location?: string | null;
          owner_id?: string;
          scheduled_at?: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["gym_session_status"];
          title?: string | null;
          updated_at?: string;
        };
        Update: {
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          location?: string | null;
          owner_id?: string;
          scheduled_at?: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["gym_session_status"];
          title?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gym_sessions_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          clerk_updated_at: string;
          created_at: string;
          display_name: string;
          email: string;
          id: string;
          invite_code: string;
          locale: string;
          preferences_updated_at: string | null;
          theme: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          clerk_updated_at: string;
          created_at?: string;
          display_name: string;
          email: string;
          id: string;
          invite_code?: string;
          locale?: string;
          preferences_updated_at?: string | null;
          theme?: string;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          clerk_updated_at?: string;
          created_at?: string;
          display_name?: string;
          email?: string;
          id?: string;
          invite_code?: string;
          locale?: string;
          preferences_updated_at?: string | null;
          theme?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      session_participants: {
        Row: {
          created_at: string;
          invite_status: Database["public"]["Enums"]["session_invite_status"];
          invited_by: string | null;
          responded_at: string | null;
          role: Database["public"]["Enums"]["session_participant_role"];
          session_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          invite_status?: Database["public"]["Enums"]["session_invite_status"];
          invited_by?: string | null;
          responded_at?: string | null;
          role?: Database["public"]["Enums"]["session_participant_role"];
          session_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          invite_status?: Database["public"]["Enums"]["session_invite_status"];
          invited_by?: string | null;
          responded_at?: string | null;
          role?: Database["public"]["Enums"]["session_participant_role"];
          session_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_participants_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_participants_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "gym_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_participants_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      are_buddies: {
        Args: { first_user_id: string; second_user_id: string };
        Returns: boolean;
      };
      can_view_session: {
        Args: { target_session_id: string };
        Returns: boolean;
      };
      create_gym_session: {
        Args: {
          invitee_ids?: string[];
          session_location?: string;
          session_scheduled_at?: string;
          session_status: Database["public"]["Enums"]["gym_session_status"];
          session_title?: string;
        };
        Returns: string;
      };
      delete_profile_from_clerk: {
        Args: { incoming_id: string };
        Returns: undefined;
      };
      f_unaccent: { Args: { value: string }; Returns: string };
      find_user_by_invite_code: {
        Args: { code: string };
        Returns: {
          avatar_url: string;
          display_name: string;
          id: string;
          relation: Database["public"]["Enums"]["buddy_relation"];
        }[];
      };
      generate_invite_code: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      invite_to_gym_session: {
        Args: { invitee_ids: string[]; target_session_id: string };
        Returns: undefined;
      };
      is_session_editable: {
        Args: {
          target_session: Omit<
            Database["public"]["Tables"]["gym_sessions"]["Row"],
            Database["public"]["Tables"]["gym_sessions"]["ComputedFields"]
          >;
        };
        Returns: boolean;
      };
      is_session_member: {
        Args: { target_session_id: string; target_user_id: string };
        Returns: boolean;
      };
      is_within_session_edit_window: {
        Args: { session_completed_at: string };
        Returns: boolean;
      };
      list_last_trained_together: {
        Args: Record<PropertyKey, never>;
        Returns: {
          last_trained_together_at: string;
          user_id: string;
        }[];
      };
      list_session_history: {
        Args: {
          before_happened_at?: string;
          before_session_id?: string;
          page_size?: number;
        };
        Returns: {
          happened_at: string;
          id: string;
          scheduled_at: string;
          started_at: string;
          status: Database["public"]["Enums"]["gym_session_status"];
          title: string;
        }[];
      };
      regenerate_invite_code: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      search_users: {
        Args: { query: string };
        Returns: {
          avatar_url: string;
          display_name: string;
          id: string;
          relation: Database["public"]["Enums"]["buddy_relation"];
        }[];
      };
      send_buddy_request: {
        Args: { target_user_id: string };
        Returns: Database["public"]["Enums"]["buddy_relation"];
      };
      session_edit_window_closes_at: {
        Args: { session_completed_at: string };
        Returns: string;
      };
      sync_profile_from_clerk: {
        Args: {
          incoming_avatar_url?: string;
          incoming_clerk_updated_at: string;
          incoming_display_name: string;
          incoming_email: string;
          incoming_id: string;
        };
        Returns: string;
      };
      uid: { Args: Record<PropertyKey, never>; Returns: string };
    };
    Enums: {
      buddy_connection_status: "pending" | "accepted" | "declined";
      buddy_relation: "none" | "pending_out" | "pending_in" | "buddy";
      gym_session_status: "planned" | "active" | "completed" | "cancelled";
      session_invite_status:
        "invited" | "accepted" | "declined" | "left" | "removed";
      session_participant_role: "owner" | "participant";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      buddy_connection_status: ["pending", "accepted", "declined"],
      buddy_relation: ["none", "pending_out", "pending_in", "buddy"],
      gym_session_status: ["planned", "active", "completed", "cancelled"],
      session_invite_status: [
        "invited",
        "accepted",
        "declined",
        "left",
        "removed",
      ],
      session_participant_role: ["owner", "participant"],
    },
  },
} as const;
