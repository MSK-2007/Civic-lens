import type {
  ComplaintPriority,
  ComplaintStatus,
  DepartmentCategory,
  DepartmentSlug,
  NotificationType,
  UserRole,
} from '@civiclens/types';

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          phone: string | null;
          avatar_url: string | null;
          role: UserRole;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name: string;
          phone?: string | null;
          avatar_url?: string | null;
          role?: UserRole;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          email?: string;
          full_name?: string;
          phone?: string | null;
          avatar_url?: string | null;
          role?: UserRole;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      departments: {
        Row: {
          id: string;
          category: DepartmentCategory;
          slug: DepartmentSlug;
          name: string;
          code: string;
          description: string;
          sla_target_hours: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          category: DepartmentCategory;
          slug: DepartmentSlug;
          name: string;
          code: string;
          description: string;
          sla_target_hours: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          category?: DepartmentCategory;
          slug?: DepartmentSlug;
          name?: string;
          code?: string;
          description?: string;
          sla_target_hours?: number;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_departments: {
        Row: {
          id: string;
          user_id: string;
          department_id: string;
          is_primary: boolean;
          is_active: boolean;
          assigned_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          department_id: string;
          is_primary?: boolean;
          is_active?: boolean;
          assigned_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          is_primary?: boolean;
          is_active?: boolean;
          assigned_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_departments_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_departments_department_id_fkey';
            columns: ['department_id'];
            isOneToOne: false;
            referencedRelation: 'departments';
            referencedColumns: ['id'];
          },
        ];
      };
      admin_audit_logs: {
        Row: {
          id: string;
          actor_id: string | null;
          actor_role: UserRole | null;
          action: string;
          target_user_id: string | null;
          target_department_id: string | null;
          metadata: Json;
          ip_address: string | null;
          user_agent: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id?: string | null;
          actor_role?: UserRole | null;
          action: string;
          target_user_id?: string | null;
          target_department_id?: string | null;
          metadata?: Json;
          ip_address?: string | null;
          user_agent?: string | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      user_security_events: {
        Row: {
          id: string;
          user_id: string;
          event_type: string;
          provider: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          event_type: string;
          provider?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'user_security_events_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      complaints: {
        Row: {
          id: string;
          reference_number: string;
          reporter_id: string;
          department_id: string;
          category: DepartmentCategory;
          title: string;
          description: string;
          status: ComplaintStatus;
          priority: ComplaintPriority;
          latitude: number;
          longitude: number;
          address: string | null;
          ward: string | null;
          current_assignee_id: string | null;
          sla_due_at: string;
          resolved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          reference_number?: string;
          reporter_id: string;
          department_id: string;
          category: DepartmentCategory;
          title: string;
          description: string;
          status?: ComplaintStatus;
          priority?: ComplaintPriority;
          latitude: number;
          longitude: number;
          address?: string | null;
          ward?: string | null;
          current_assignee_id?: string | null;
          sla_due_at?: string;
          resolved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          description?: string;
          status?: ComplaintStatus;
          priority?: ComplaintPriority;
          latitude?: number;
          longitude?: number;
          address?: string | null;
          ward?: string | null;
          current_assignee_id?: string | null;
          resolved_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      complaint_assignments: {
        Row: {
          id: string;
          complaint_id: string;
          department_id: string;
          assignee_id: string;
          assigned_by: string;
          notes: string | null;
          is_active: boolean;
          assigned_at: string;
          unassigned_at: string | null;
        };
        Insert: {
          id?: string;
          complaint_id: string;
          department_id: string;
          assignee_id: string;
          assigned_by: string;
          notes?: string | null;
          is_active?: boolean;
          assigned_at?: string;
          unassigned_at?: string | null;
        };
        Update: {
          notes?: string | null;
          is_active?: boolean;
          unassigned_at?: string | null;
        };
        Relationships: [];
      };
      complaint_attachments: {
        Row: {
          id: string;
          complaint_id: string;
          uploaded_by: string;
          storage_bucket: string;
          storage_path: string;
          original_filename: string;
          mime_type: string;
          size_bytes: number;
          caption: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          complaint_id: string;
          uploaded_by: string;
          storage_bucket?: string;
          storage_path: string;
          original_filename: string;
          mime_type: string;
          size_bytes: number;
          caption?: string | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      complaint_status_history: {
        Row: {
          id: string;
          complaint_id: string;
          from_status: ComplaintStatus | null;
          to_status: ComplaintStatus;
          changed_by: string;
          reason: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          complaint_id: string;
          from_status?: ComplaintStatus | null;
          to_status: ComplaintStatus;
          changed_by: string;
          reason?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          recipient_id: string;
          complaint_id: string | null;
          type: NotificationType;
          title: string;
          body: string;
          metadata: Json;
          is_read: boolean;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          recipient_id: string;
          complaint_id?: string | null;
          type: NotificationType;
          title: string;
          body: string;
          metadata?: Json;
          is_read?: boolean;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          is_read?: boolean;
          read_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_administrator: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_active_department_officer: {
        Args: { dept_id: string };
        Returns: boolean;
      };
      bootstrap_first_administrator: {
        Args: { target_user_id: string; bootstrap_note?: string };
        Returns: Database['public']['Tables']['profiles']['Row'];
      };
      can_view_complaint: {
        Args: { target_complaint_id: string };
        Returns: boolean;
      };
      is_valid_complaint_status_transition: {
        Args: { p_from: ComplaintStatus; p_to: ComplaintStatus };
        Returns: boolean;
      };
      create_complaint_with_history: {
        Args: {
          p_category: DepartmentCategory;
          p_title: string;
          p_description: string;
          p_latitude: number;
          p_longitude: number;
          p_address?: string | null;
          p_ward?: string | null;
        };
        Returns: Database['public']['Tables']['complaints']['Row'];
      };
      assign_complaint_to_officer: {
        Args: {
          p_complaint_id: string;
          p_assignee_id: string;
          p_notes?: string | null;
        };
        Returns: Database['public']['Tables']['complaint_assignments']['Row'];
      };
      transition_complaint_status: {
        Args: {
          p_complaint_id: string;
          p_to_status: ComplaintStatus;
          p_reason?: string | null;
        };
        Returns: Database['public']['Tables']['complaints']['Row'];
      };
      finalize_complaint_attachment: {
        Args: {
          p_attachment_id: string;
          p_complaint_id: string;
          p_storage_path: string;
          p_original_filename: string;
          p_mime_type: string;
          p_size_bytes: number;
          p_caption?: string | null;
        };
        Returns: Database['public']['Tables']['complaint_attachments']['Row'];
      };
      cleanup_abandoned_complaint_uploads: {
        Args: { p_older_than?: string };
        Returns: number;
      };
    };
    Enums: {
      user_role: UserRole;
      department_category: DepartmentCategory;
      complaint_status: ComplaintStatus;
      complaint_priority: ComplaintPriority;
      notification_type: NotificationType;
    };
    CompositeTypes: Record<string, never>;
  };
}
